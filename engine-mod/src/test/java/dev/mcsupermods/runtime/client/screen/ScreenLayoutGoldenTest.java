package dev.mcsupermods.runtime.client.screen;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonNull;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.google.gson.JsonPrimitive;
import dev.mcsupermods.runtime.client.hud.HudLayout;
import dev.mcsupermods.runtime.loader.ParseResult;
import dev.mcsupermods.runtime.loader.ScreenDefinition;
import dev.mcsupermods.runtime.registry.screen.ScreenLayout;
import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.TreeMap;
import net.minecraft.resources.Identifier;
import org.junit.jupiter.api.Test;

/**
 * The cross-language screen layout golden (ADR 0142 D2, D14; B1004): {@code fixtures/screen-layout/golden.json} holds
 * sample screen definitions with their pictures' sizes, a set of windows and GUI scales, and for each screen where every
 * drawn part goes (from the background's corner, and on the screen for each window and scale), plus how bars are cut by
 * a value. The Screen Studio (B1010) reads the same file and must place the same parts in the same places. The runtime
 * ({@link ScreenGeometry}) is the reference and this test is the writer: {@code UPDATE_GOLDENS=1 ./gradlew --no-daemon test
 * --tests '*ScreenLayoutGoldenTest'} rewrites every computed value from the inputs. Each sample definition is also the
 * GameTest file of the same id ({@code src/gametest/resources/msm/msm_test/screen/}), which the client GameTest opens.
 */
class ScreenLayoutGoldenTest {
    static {
        // ScreenDefinition first: its nested records' Codecs read its PLACE, so touching ScreenDefinition.Title before
        // ScreenDefinition itself builds ScreenDefinition.CODEC around a Title.CODEC that is still null (a class-init
        // cycle; the runtime's scanner always loads ScreenDefinition first).
        java.util.Objects.requireNonNull(ScreenDefinition.CODEC);
    }

    static Path folder() {
        String property = System.getProperty("msm.screen.layout");
        return property != null ? Path.of(property) : Path.of("..", "fixtures", "screen-layout");
    }

    @Test
    void screenLayoutMatchesTheGolden() throws IOException {
        Path file = folder().resolve("golden.json");
        JsonObject golden = JsonParser.parseString(Files.readString(file)).getAsJsonObject();
        assertEquals(1, golden.get("format").getAsInt());
        JsonObject computed = compute(golden);
        if ("1".equals(System.getenv("UPDATE_GOLDENS"))) {
            Files.writeString(file, write(computed, "") + "\n");
            return;
        }
        assertEquals(computed, golden, "golden.json differs from ScreenGeometry; run with UPDATE_GOLDENS=1 if the change is meant");
        Set<Integer> scales = new HashSet<>();
        for (JsonElement view : golden.getAsJsonArray("views")) {
            scales.add(view.getAsJsonObject().get("scale").getAsInt());
        }
        assertEquals(Set.of(1, 2, 3, 4), scales, "GUI scales 1 to 4");
        assertTrue(golden.getAsJsonArray("screens").size() >= 2, "at least two screens");
    }

    /** Each sample definition is the GameTest definition of its id, so the client GameTest opens what the golden pins. */
    @Test
    void theSamplesAreTheGameTestScreens() throws IOException {
        JsonObject golden = JsonParser.parseString(Files.readString(folder().resolve("golden.json"))).getAsJsonObject();
        for (JsonElement e : golden.getAsJsonArray("screens")) {
            JsonObject screen = e.getAsJsonObject();
            Identifier id = Identifier.parse(screen.get("id").getAsString());
            Path gametest = Path.of("src", "gametest", "resources", "msm", id.getNamespace(), "screen", id.getPath() + ".json");
            assertTrue(Files.exists(gametest), "no GameTest screen " + gametest);
            assertEquals(JsonParser.parseString(Files.readString(gametest)), screen.get("definition"), id + " differs from " + gametest);
        }
    }

    static ScreenDefinition definition(JsonObject screen) {
        ParseResult<ScreenDefinition> parsed = ScreenDefinition.parse(screen.get("definition"));
        assertTrue(parsed.errors().isEmpty(), screen.get("id") + ": " + parsed.errors());
        return parsed.definition().orElseThrow();
    }

    /** The golden with every computed value recomputed from its inputs. */
    static JsonObject compute(JsonObject golden) {
        JsonObject out = golden.deepCopy();
        JsonObject constants = new JsonObject();
        constants.addProperty("item_size", ScreenGeometry.ITEM_SIZE);
        constants.addProperty("slot_size", ScreenLayout.SLOT_SIZE);
        constants.addProperty("hotbar_gap", ScreenLayout.HOTBAR_GAP);
        constants.addProperty("inventory_label_above", ScreenGeometry.INVENTORY_LABEL_ABOVE);
        constants.addProperty("label_grey", ScreenDefinition.LABEL_GREY);
        constants.add("default_size", ints(ScreenDefinition.Size.DEFAULT.width(), ScreenDefinition.Size.DEFAULT.height()));
        constants.add("default_title", ints(ScreenDefinition.Title.DEFAULT.x(), ScreenDefinition.Title.DEFAULT.y()));
        ScreenDefinition.Place inventory = ScreenDefinition.Inventory.DEFAULT.at(ScreenDefinition.Size.DEFAULT);
        constants.addProperty("default_inventory_from_bottom", ScreenDefinition.Size.DEFAULT.height() - inventory.y());
        constants.addProperty("default_inventory_x", inventory.x());
        JsonObject sources = new JsonObject();
        for (ScreenDefinition.BarSource source : ScreenDefinition.BarSource.values()) {
            int[] pair = ScreenGeometry.values(source, i -> i);
            JsonObject row = new JsonObject();
            row.addProperty("value_index", pair[0]);
            row.addProperty("max_index", pair[1]);
            row.addProperty("direction", source.defaultDirection().id());
            sources.add(source.id(), row);
        }
        constants.add("bar_sources", sources);
        out.add("constants", constants);

        for (JsonElement e : out.getAsJsonArray("screens")) {
            JsonObject screen = e.getAsJsonObject();
            ScreenDefinition definition = definition(screen);
            Map<Identifier, Optional<int[]>> pictures = new HashMap<>();
            for (Map.Entry<String, JsonElement> p : screen.getAsJsonObject("pictures").entrySet()) {
                JsonArray size = p.getValue().getAsJsonArray();
                pictures.put(Identifier.parse(p.getKey()), Optional.of(new int[] {size.get(0).getAsInt(), size.get(1).getAsInt()}));
            }
            ScreenGeometry.Layout local = ScreenGeometry.layout(definition, id -> pictures.getOrDefault(id, Optional.empty()),
                    new ScreenGeometry.Point(0, 0));
            screen.add("layout", layout(local, true));
            screen.addProperty("name", screen.get("id").getAsString());
            JsonArray cases = new JsonArray();
            for (JsonElement v : out.getAsJsonArray("views")) {
                JsonObject view = v.getAsJsonObject();
                JsonArray window = view.getAsJsonArray("window");
                int scale = view.get("scale").getAsInt();
                int w = HudLayout.guiSize(window.get(0).getAsInt(), scale);
                int h = HudLayout.guiSize(window.get(1).getAsInt(), scale);
                ScreenGeometry.Point origin = ScreenGeometry.origin(w, h, definition.size());
                ScreenGeometry.Layout placed = ScreenGeometry.layout(definition, id -> pictures.getOrDefault(id, Optional.empty()), origin);
                JsonObject row = layout(placed, false);
                // The Screen Studio's case shape (B1010): the screen's own slots, then the inventory's 27 and the
                // hotbar's 9 apart, each [x, y]; no inventory or hotbar key when the inventory is hidden.
                JsonArray all = row.remove("slots").getAsJsonArray();
                int own = definition.slots().size();
                JsonArray slots = new JsonArray();
                JsonArray rows = new JsonArray();
                JsonArray hotbar = new JsonArray();
                for (int i = 0; i < all.size(); i++) {
                    (i < own ? slots : i < own + ScreenLayout.INVENTORY_SLOTS ? rows : hotbar).add(all.get(i));
                }
                row.add("slots", slots);
                if (!rows.isEmpty()) {
                    row.add("inventory", rows);
                    row.add("hotbar", hotbar);
                }
                row.add("window", window.deepCopy());
                row.addProperty("scale", scale);
                row.add("gui", ints(w, h));
                row.addProperty("left", origin.x());
                row.addProperty("top", origin.y());
                cases.add(row);
            }
            screen.remove("views");
            screen.add("cases", cases);
        }
        for (JsonElement e : out.getAsJsonArray("bar_cuts")) {
            JsonObject c = e.getAsJsonObject();
            JsonArray size = c.getAsJsonArray("size");
            ScreenDefinition.BarDirection direction = ScreenDefinition.BarDirection.valueOf(c.get("direction").getAsString().toUpperCase(Locale.ROOT));
            ScreenGeometry.Cut cut = ScreenGeometry.cut(direction, size.get(0).getAsInt(), size.get(1).getAsInt(), c.get("value").getAsInt(),
                    c.get("max").getAsInt());
            c.add("cut", ints(cut.x(), cut.y(), cut.u(), cut.v(), cut.width(), cut.height()));
            c.addProperty("filled", ScreenGeometry.filled(
                    direction == ScreenDefinition.BarDirection.RIGHT || direction == ScreenDefinition.BarDirection.LEFT ? size.get(0).getAsInt()
                            : size.get(1).getAsInt(),
                    c.get("value").getAsInt(), c.get("max").getAsInt()));
        }
        // Normalise numbers as the writer does, so the comparison is between equal representations.
        return JsonParser.parseString(write(out, "")).getAsJsonObject();
    }

    /** A layout as JSON; {@code full} adds each slot's role and index and each bar's source, direction and picture. */
    static JsonObject layout(ScreenGeometry.Layout layout, boolean full) {
        JsonObject out = new JsonObject();
        ScreenGeometry.Rect b = layout.background();
        out.add("background", ints(b.x(), b.y(), b.width(), b.height()));
        out.add("title", ints(layout.title().x(), layout.title().y()));
        out.add("inventory_label", layout.inventoryLabel().<JsonElement>map(p -> ints(p.x(), p.y())).orElse(JsonNull.INSTANCE));
        JsonArray labels = new JsonArray();
        layout.labels().forEach(p -> labels.add(ints(p.x(), p.y())));
        out.add("labels", labels);
        JsonArray slots = new JsonArray();
        for (ScreenGeometry.SlotPlace slot : layout.slots()) {
            if (full) {
                JsonObject row = new JsonObject();
                row.addProperty("role", slot.role().name().toLowerCase(Locale.ROOT));
                row.addProperty("index", slot.index());
                row.addProperty("x", slot.x());
                row.addProperty("y", slot.y());
                slots.add(row);
            } else {
                slots.add(ints(slot.x(), slot.y()));
            }
        }
        out.add("slots", slots);
        JsonArray bars = new JsonArray();
        for (ScreenGeometry.BarPlace bar : layout.bars()) {
            ScreenGeometry.Rect r = bar.rect();
            if (full) {
                JsonObject row = new JsonObject();
                row.addProperty("source", bar.source().id());
                row.addProperty("direction", bar.direction().id());
                row.addProperty("picture", bar.picture().toString());
                row.add("rect", ints(r.x(), r.y(), r.width(), r.height()));
                bars.add(row);
            } else {
                bars.add(ints(r.x(), r.y(), r.width(), r.height()));
            }
        }
        out.add("bars", bars);
        return out;
    }

    static JsonArray ints(int... values) {
        JsonArray out = new JsonArray();
        for (int v : values) {
            out.add(v);
        }
        return out;
    }

    /** Two-space JSON, sorted keys, arrays of plain values on one line, numbers as plain decimals. */
    static String write(JsonElement element, String indent) {
        if (element.isJsonObject()) {
            Map<String, JsonElement> sorted = new TreeMap<>(element.getAsJsonObject().asMap());
            if (sorted.isEmpty()) {
                return "{}";
            }
            List<String> lines = new ArrayList<>();
            String inner = indent + "  ";
            sorted.forEach((key, value) -> lines.add(inner + new JsonPrimitive(key) + ": " + write(value, inner)));
            return "{\n" + String.join(",\n", lines) + "\n" + indent + "}";
        }
        if (element.isJsonArray()) {
            JsonArray array = element.getAsJsonArray();
            if (array.isEmpty()) {
                return "[]";
            }
            boolean flat = true;
            for (JsonElement item : array) {
                flat &= item.isJsonPrimitive();
            }
            List<String> items = new ArrayList<>();
            String inner = indent + "  ";
            for (JsonElement item : array) {
                items.add(flat ? write(item, inner) : inner + write(item, inner));
            }
            if (flat) {
                return "[" + String.join(", ", items) + "]";
            }
            return "[\n" + String.join(",\n", items) + "\n" + indent + "]";
        }
        if (element.isJsonPrimitive() && element.getAsJsonPrimitive().isNumber()) {
            BigDecimal value = new BigDecimal(element.getAsJsonPrimitive().getAsNumber().toString()).stripTrailingZeros();
            if (value.signum() == 0) {
                return "0";
            }
            return value.scale() < 0 ? value.setScale(0, RoundingMode.UNNECESSARY).toPlainString() : value.toPlainString();
        }
        return element.toString();
    }
}
