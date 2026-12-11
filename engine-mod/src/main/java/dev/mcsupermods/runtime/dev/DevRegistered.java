package dev.mcsupermods.runtime.dev;

import dev.mcsupermods.runtime.MsmRuntime;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.AtomicMoveNotSupportedException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;
import java.util.TreeSet;
import java.util.function.BiFunction;
import java.util.function.Function;
import java.util.regex.Pattern;
import net.fabricmc.fabric.api.event.lifecycle.v1.ServerLifecycleEvents;
import net.minecraft.SharedConstants;
import net.minecraft.core.Registry;
import net.minecraft.core.component.DataComponents;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.resources.Identifier;
import net.minecraft.resources.ResourceKey;
import net.minecraft.world.entity.EntityDimensions;
import net.minecraft.world.entity.EntityType;

/**
 * What each namespace but {@code minecraft} registered, as the running game reports it, written in dev mode only (ADR
 * 0151 D10, B1251). On a dev-mode server ({@link DevMode#active()}: a client's integrated server with a valid
 * {@code msm-dev/dev.json}, never a dedicated server), at {@code SERVER_STARTED}, this reads the built-in registries of
 * blocks, items, entity types and sound events through their public methods only and writes {@code <dev folder>/}{@value
 * #FILE}, which the app reads as it reads a save (B1240's {@code registered.ts}) and shows on a mod's page **What this
 * mod does**. It is the game's own answer, never a reading of a mod's code; the file stays on the user's machine and the
 * runtime never ships, sends or exports it.
 *
 * <p>Format {@value #FORMAT} (B1240's format, sorted keys, one thing per line, namespaces and ids sorted):
 *
 * <pre>
 * {
 *   "cut": true,                      (only when the file was cut at {@value #MAX_BYTES} bytes)
 *   "formatVersion": 1,
 *   "mcVersion": "&lt;WorldVersion.id()&gt;",
 *   "namespaces": {
 *     "&lt;ns&gt;": {
 *       "blocks": [{"hardness": 3.0, "id": "&lt;ns&gt;:&lt;path&gt;", "light": 4, "resistance": 3.0}, ...],
 *       "entities": [{"category": "creature", "height": 1.4, "id": "...", "width": 0.6}, ...],
 *       "items": [{"food": false, "id": "...", "maxDamage": 0, "maxStack": 64}, ...],
 *       "sounds": ["&lt;ns&gt;:&lt;path&gt;", ...]
 *     }
 *   }
 * }
 * </pre>
 *
 * A block gives its default destroy time ({@code hardness}; -1 for one that cannot be broken), its explosion resistance
 * and its default state's light; an item its default stack size, its default {@code max_damage} (0 when it has none) and
 * whether it has a {@code food} component by default; an entity type its mob category and its dimensions. Numbers are the
 * game's floats, kept within the reader's bounds ({@value #MAX_NUMBER}); an id or category the reader would refuse (too
 * long) is left out, so that one odd entry never makes the whole file unreadable. A namespace with nothing registered is
 * left out. Beyond {@value #MAX_BYTES} bytes, or {@value #MAX_THINGS} things in one list, or {@value #MAX_NAMESPACES}
 * namespaces, the rest is left out and {@code "cut": true} says so. Written only when its text changed, atomically.
 */
public final class DevRegistered {
    /** The file's name in the dev folder. */
    public static final String FILE = "registered.json";
    /** The format number written in the file. */
    public static final int FORMAT = 1;
    /** The file is never larger than this (the reader's limit). */
    public static final int MAX_BYTES = 8 * 1024 * 1024;
    /** At most this many things in one list (the reader's limit). */
    public static final int MAX_THINGS = 200_000;
    /** At most this many namespaces (the reader's limit). */
    public static final int MAX_NAMESPACES = 4096;
    /** Numbers are kept within plus or minus this (the reader's limit). */
    public static final float MAX_NUMBER = 1e9f;
    /** The namespace left out (Minecraft's own). */
    public static final String MINECRAFT = "minecraft";

    /** The reader's patterns: a namespace, an id's path and a mob category. */
    private static final Pattern NAMESPACE = Pattern.compile("[a-z0-9_.-]{1,64}");
    private static final Pattern PATH = Pattern.compile("[a-z0-9_./-]{1,256}");
    private static final Pattern CATEGORY = Pattern.compile("[a-z0-9_]{1,64}");
    /** Room kept for closing the open namespace, the file and the cut marker. */
    private static final int CLOSING_ROOM = 256;

    private DevRegistered() {}

    /** One block: its default destroy time, explosion resistance and the default state's light (0 to 15). */
    public record Block(String id, float hardness, float resistance, int light) {}

    /** One item: its default stack size (1 to 99), default max damage (0 when none) and whether it is food. */
    public record Item(String id, int maxStack, int maxDamage, boolean food) {}

    /** One entity type: its mob category as the game names it and its dimensions. */
    public record Entity(String id, String category, float width, float height) {}

    /** What one namespace registered, each list sorted by id. */
    public record Namespace(List<Block> blocks, List<Item> items, List<Entity> entities, List<String> sounds) {
        boolean isEmpty() {
            return blocks.isEmpty() && items.isEmpty() && entities.isEmpty() && sounds.isEmpty();
        }

        int things() {
            return blocks.size() + items.size() + entities.size() + sounds.size();
        }
    }

    /**
     * The file's text and what went into it.
     *
     * @param text       the text (UTF-8, at most the given bytes)
     * @param namespaces the namespaces written
     * @param things     the things written over all namespaces
     * @param cut        true when something was left out for size
     */
    public record Rendered(String text, int namespaces, int things, boolean cut) {}

    /**
     * What {@link #write} did.
     *
     * @param file       the file
     * @param written    true when the file was written, false when it already held the same text
     * @param namespaces the namespaces in the file
     * @param things     the things in the file
     * @param cut        true when the file was cut
     */
    public record Result(Path file, boolean written, int namespaces, int things, boolean cut) {}

    /** Registers the {@code SERVER_STARTED} listener (from {@link DevMode#register()}). */
    static void register() {
        ServerLifecycleEvents.SERVER_STARTED.register(server -> writeFor(DevMode.current()));
    }

    /**
     * {@code SERVER_STARTED}: writes the file into {@code state}'s dev folder when dev mode is on ({@code state} not null);
     * with dev mode off (always on a dedicated server) nothing is read or written. Never throws: a failure is logged.
     */
    public static Optional<Result> writeFor(DevMode.State state) {
        if (state == null) {
            return Optional.empty();
        }
        try {
            Result result = write(state.root());
            if (result.written()) {
                MsmRuntime.LOGGER.info("[{}] dev mode: wrote what {} namespace(s) registered, {} thing(s){}, to {}", MsmRuntime.MOD_ID,
                        result.namespaces(), result.things(), result.cut() ? " (cut at the size limit)" : "", result.file());
            }
            return Optional.of(result);
        } catch (IOException | RuntimeException e) {
            MsmRuntime.LOGGER.warn("[{}] dev mode: could not write {}: {}", MsmRuntime.MOD_ID, FILE, e.toString());
            return Optional.empty();
        }
    }

    /** Writes what the running game registered to {@code root/}{@value #FILE} when it changed. */
    public static Result write(Path root) throws IOException {
        Rendered rendered = render(SharedConstants.getCurrentVersion().id(), collect(), MAX_BYTES);
        Path file = root.resolve(FILE);
        Result result = new Result(file, false, rendered.namespaces(), rendered.things(), rendered.cut());
        if (rendered.text().equals(DevMode.readOrNull(file))) {
            return result;
        }
        Files.createDirectories(root);
        Path temp = root.resolve(FILE + ".tmp");
        Files.writeString(temp, rendered.text(), StandardCharsets.UTF_8);
        try {
            Files.move(temp, file, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
        } catch (AtomicMoveNotSupportedException e) {
            Files.move(temp, file, StandardCopyOption.REPLACE_EXISTING);
        }
        return new Result(file, true, rendered.namespaces(), rendered.things(), rendered.cut());
    }

    /**
     * What every namespace but {@code minecraft} registered, from the built-in registries through public methods only,
     * by namespace (sorted), each list sorted by id. Ids the reader would refuse are left out.
     */
    public static Map<String, Namespace> collect() {
        Map<String, List<Block>> blocks = byNamespace(BuiltInRegistries.BLOCK, (id, block) -> new Block(id, block.defaultDestroyTime(),
                block.getExplosionResistance(), block.defaultBlockState().getLightEmission()));
        Map<String, List<Item>> items = byNamespace(BuiltInRegistries.ITEM, (id, item) -> new Item(id, item.getDefaultMaxStackSize(),
                item.components().getOrDefault(DataComponents.MAX_DAMAGE, 0), item.components().has(DataComponents.FOOD)));
        Map<String, List<Entity>> entities = byNamespace(BuiltInRegistries.ENTITY_TYPE, (id, type) -> entity(id, type));
        Map<String, List<String>> sounds = byNamespace(BuiltInRegistries.SOUND_EVENT, (id, sound) -> id);
        TreeMap<String, Namespace> out = new TreeMap<>();
        for (String namespace : union(blocks, items, entities, sounds)) {
            Namespace one = new Namespace(blocks.getOrDefault(namespace, List.of()), items.getOrDefault(namespace, List.of()),
                    entities.getOrDefault(namespace, List.of()), sounds.getOrDefault(namespace, List.of()));
            if (!one.isEmpty()) {
                out.put(namespace, one);
            }
        }
        return out;
    }

    private static Entity entity(String id, EntityType<?> type) {
        String category = type.getCategory().getName();
        if (category == null || !CATEGORY.matcher(category).matches()) {
            return null;
        }
        EntityDimensions dimensions = type.getDimensions();
        return new Entity(id, category, dimensions.width(), dimensions.height());
    }

    /** The registry's entries outside {@code minecraft}, as {@code make} turns them into things (null leaves one out). */
    private static <T, R> Map<String, List<R>> byNamespace(Registry<T> registry, BiFunction<String, T, R> make) {
        TreeMap<String, TreeMap<String, R>> sorted = new TreeMap<>();
        for (Map.Entry<ResourceKey<T>, T> entry : registry.entrySet()) {
            Identifier id = entry.getKey().identifier();
            String namespace = id.getNamespace();
            if (MINECRAFT.equals(namespace) || !isId(namespace, id.getPath())) {
                continue;
            }
            R thing = make.apply(id.toString(), entry.getValue());
            if (thing != null) {
                sorted.computeIfAbsent(namespace, n -> new TreeMap<>()).put(id.toString(), thing);
            }
        }
        Map<String, List<R>> out = new TreeMap<>();
        sorted.forEach((namespace, things) -> out.put(namespace, List.copyOf(things.values())));
        return out;
    }

    @SafeVarargs
    private static List<String> union(Map<String, ? extends List<?>>... maps) {
        TreeSet<String> all = new TreeSet<>();
        for (Map<String, ? extends List<?>> map : maps) {
            all.addAll(map.keySet());
        }
        return new ArrayList<>(all);
    }

    /** True when the reader takes {@code id} as an id of {@code namespace} ({@code namespace:path}). */
    static boolean inNamespace(String namespace, String id) {
        return id != null && id.startsWith(namespace + ":") && isId(namespace, id.substring(namespace.length() + 1));
    }

    /** True when the reader takes {@code namespace:path} as an id. */
    static boolean isId(String namespace, String path) {
        return NAMESPACE.matcher(namespace).matches() && PATH.matcher(path).matches();
    }

    /**
     * The file's text for {@code version} and {@code namespaces} (see the class comment), at most {@code maxBytes} bytes in
     * UTF-8. {@code minecraft} and namespaces with nothing in them are left out; ids the reader would refuse are left out.
     * Pure: the JUnit test renders made-up namespaces through it.
     */
    public static Rendered render(String version, Map<String, Namespace> namespaces, int maxBytes) {
        String head = "{\n  \"formatVersion\": " + FORMAT + ",\n  \"mcVersion\": " + quote(version) + ",\n  \"namespaces\": {";
        String cutHead = "{\n  \"cut\": true," + head.substring(1);
        int budget = maxBytes - utf8Length(cutHead) - CLOSING_ROOM;
        // The body is ASCII only (namespaces, ids and categories are checked against the reader's patterns), so its length
        // in chars is its length in bytes; only the head's version is measured in UTF-8.
        StringBuilder body = new StringBuilder();
        boolean cut = false;
        int written = 0;
        int things = 0;
        for (Map.Entry<String, Namespace> entry : new TreeMap<>(namespaces).entrySet()) {
            String namespace = entry.getKey();
            Namespace one = entry.getValue();
            if (MINECRAFT.equals(namespace) || !NAMESPACE.matcher(namespace).matches() || one.isEmpty()) {
                continue;
            }
            String open = (written == 0 ? "\n" : ",\n") + "    " + quote(namespace) + ": {";
            if (cut || written >= MAX_NAMESPACES || body.length() + open.length() > budget) {
                cut = true;
                break;
            }
            body.append(open);
            Counter counter = new Counter(body, budget);
            counter.list("blocks", sortedBy(one.blocks(), Block::id), block -> inNamespace(namespace, block.id()) ? "{\"hardness\": "
                    + number(block.hardness(), -MAX_NUMBER) + ", \"id\": " + quote(block.id()) + ", \"light\": "
                    + Math.clamp(block.light(), 0, 15) + ", \"resistance\": " + number(block.resistance(), -MAX_NUMBER) + "}" : null);
            counter.list("entities", sortedBy(one.entities(), Entity::id),
                    entity -> inNamespace(namespace, entity.id()) && entity.category() != null && CATEGORY.matcher(entity.category()).matches()
                            ? "{\"category\": " + quote(entity.category()) + ", \"height\": " + number(entity.height(), 0) + ", \"id\": "
                                    + quote(entity.id()) + ", \"width\": " + number(entity.width(), 0) + "}"
                            : null);
            counter.list("items", sortedBy(one.items(), Item::id), item -> inNamespace(namespace, item.id()) ? "{\"food\": " + item.food()
                    + ", \"id\": " + quote(item.id()) + ", \"maxDamage\": " + Math.clamp(item.maxDamage(), 0, (int) MAX_NUMBER)
                    + ", \"maxStack\": " + Math.clamp(item.maxStack(), 1, 99) + "}" : null);
            counter.list("sounds", sortedBy(one.sounds(), Function.identity()), sound -> inNamespace(namespace, sound) ? quote(sound) : null);
            body.append("\n    }");
            cut |= counter.cut;
            things += counter.things;
            written++;
        }
        String text = (cut ? cutHead : head) + body + (written == 0 ? "}\n}\n" : "\n  }\n}\n");
        return new Rendered(text, written, things, cut);
    }

    /** Appends one namespace's lists within the budget; once one thing does not fit, the rest is left out. */
    private static final class Counter {
        private final StringBuilder body;
        private final int budget;
        private boolean first = true;
        boolean cut;
        int things;

        Counter(StringBuilder body, int budget) {
            this.body = body;
            this.budget = budget;
        }

        <T> void list(String key, List<T> values, Function<T, String> render) {
            body.append(first ? "\n" : ",\n").append("      ").append(quote(key)).append(": [");
            first = false;
            int count = 0;
            for (T value : values) {
                String thing = render.apply(value);
                if (thing == null) {
                    continue;
                }
                String line = (count == 0 ? "\n" : ",\n") + "        " + thing;
                if (cut || count >= MAX_THINGS || body.length() + line.length() > budget) {
                    cut = true;
                    break;
                }
                body.append(line);
                count++;
            }
            things += count;
            body.append(count == 0 ? "]" : "\n      ]");
        }
    }

    private static <T> List<T> sortedBy(List<T> values, Function<T, String> id) {
        List<T> out = new ArrayList<>(values);
        out.sort(Comparator.comparing(id));
        return out;
    }

    /** A float as JSON: never NaN or infinite, within {@code min} and {@value #MAX_NUMBER}. */
    static String number(float value, float min) {
        float kept = Float.isNaN(value) ? 0f : Math.clamp(value, min, MAX_NUMBER);
        return Float.toString(kept);
    }

    private static int utf8Length(String text) {
        int bytes = 0;
        for (int i = 0; i < text.length(); i++) {
            char c = text.charAt(i);
            if (c < 0x80) {
                bytes++;
            } else if (c < 0x800) {
                bytes += 2;
            } else if (Character.isHighSurrogate(c)) {
                bytes += 4;
                i++;
            } else {
                bytes += 3;
            }
        }
        return bytes;
    }

    private static String quote(String text) {
        StringBuilder out = new StringBuilder(text.length() + 2).append('"');
        for (char c : text.toCharArray()) {
            if (c == '"' || c == '\\') {
                out.append('\\').append(c);
            } else if (c < 0x20) {
                out.append(String.format("\\u%04x", (int) c));
            } else {
                out.append(c);
            }
        }
        return out.append('"').toString();
    }
}
