package dev.mcsupermods.paper.actions;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonPrimitive;
import dev.mcsupermods.paper.actions.EventAction.Direction;
import dev.mcsupermods.paper.actions.EventAction.Target;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.bukkit.NamespacedKey;
import org.bukkit.util.Vector;

/**
 * Reads the actions of a command's event from the index ({@code runs.event.actions}, copied unchanged from the
 * command's definition) with the fields, defaults and limits of the Fabric runtime's {@code Action} codecs. An event
 * with an action that cannot be read is not run at all, as on Fabric, where such an event is dropped when it loads; the
 * reason is one line in words.
 */
public final class ActionReader {
    /** The most particles one {@code spawn_particle} sends, the Fabric runtime's. */
    public static final int MAX_PARTICLES = 1000;
    /** The largest {@code power} of {@code explode}, the Fabric runtime's. */
    public static final float MAX_EXPLOSION_POWER = 10;
    /** The largest {@code strength} of {@code launch} and the limit of its {@code up}, the Fabric runtime's. */
    public static final float MAX_LAUNCH = 10;

    /** The twelve action types a command's event may hold on a Paper server (ADR 0144 D5), sorted. */
    public static final List<String> TYPES = List.of("apply_effect", "damage", "explode", "give_item", "heal", "launch",
            "open_dialog", "play_sound", "run_function", "run_script", "set_block_state", "spawn_particle");

    private static final Set<String> EXPLODE_KEYS = Set.of("type", "power", "fire", "breaks_blocks", "at");
    private static final Set<String> OPEN_DIALOG_KEYS = Set.of("type", "dialog", "target");

    private ActionReader() {}

    /** The actions, or why the event cannot run ({@code error}: then {@code actions} is empty). */
    public record Result(List<EventAction> actions, Optional<String> error) {
        public Result {
            actions = List.copyOf(actions);
        }
    }

    /** An action that cannot be read, in words. */
    private static final class Refused extends Exception {
        private static final long serialVersionUID = 1L;

        Refused(String message) {
            super(message);
        }
    }

    /** Every action of {@code actions}, in order; the first that cannot be read refuses the whole event. */
    public static Result read(List<JsonObject> actions) {
        List<EventAction> out = new ArrayList<>(actions.size());
        for (int i = 0; i < actions.size(); i++) {
            try {
                out.add(one(actions.get(i)));
            } catch (Refused r) {
                return new Result(List.of(), Optional.of("action " + (i + 1) + ": " + r.getMessage()));
            }
        }
        return new Result(out, Optional.empty());
    }

    private static EventAction one(JsonObject json) throws Refused {
        JsonElement typeValue = json.get("type");
        if (!(typeValue instanceof JsonPrimitive p) || !p.isString()) {
            throw new Refused("it has no type");
        }
        String type = p.getAsString();
        return switch (type) {
            case "give_item" -> new EventAction.GiveItem(id(json, "item"), whole(json, "count", 1, 1, Integer.MAX_VALUE));
            case "heal" -> new EventAction.Heal(number(json, "amount", null, 0, Float.MAX_VALUE), target(json));
            case "damage" -> new EventAction.Damage(number(json, "amount", null, 0, Float.MAX_VALUE), target(json));
            case "launch" -> new EventAction.Launch(number(json, "strength", null, 0, MAX_LAUNCH), direction(json),
                    number(json, "up", 0f, -MAX_LAUNCH, MAX_LAUNCH), bool(json, "add", false), target(json));
            case "apply_effect" -> new EventAction.ApplyEffect(id(json, "effect"), number(json, "seconds", null, 0, Float.MAX_VALUE),
                    whole(json, "amplifier", 0, 0, 255), target(json));
            case "run_function" -> new EventAction.RunFunction(id(json, "function"));
            case "run_script" -> new EventAction.RunScript(id(json, "handler"));
            case "open_dialog" -> {
                closed(json, OPEN_DIALOG_KEYS);
                yield new EventAction.OpenDialog(id(json, "dialog"), target(json));
            }
            case "play_sound" -> new EventAction.PlaySound(id(json, "sound"), number(json, "volume", 1f, 0, Float.MAX_VALUE),
                    number(json, "pitch", 1f, 0, Float.MAX_VALUE));
            case "spawn_particle" -> particle(json);
            case "explode" -> {
                closed(json, EXPLODE_KEYS);
                yield new EventAction.Explode(number(json, "power", null, 0, MAX_EXPLOSION_POWER), bool(json, "fire", false),
                        bool(json, "breaks_blocks", false), at(json));
            }
            case "set_block_state" -> {
                int[] offset = offset(json);
                yield new EventAction.SetBlockState(text(json, "state"), offset[0], offset[1], offset[2]);
            }
            default -> throw new Refused("\"" + type.replace('_', ' ') + "\" is not an action a Paper server runs (it needs MSM's "
                    + "Fabric mod)");
        };
    }

    private static EventAction particle(JsonObject json) throws Refused {
        JsonElement written = json.get("particle");
        if (written == null) {
            throw new Refused("particle is missing");
        }
        NamespacedKey type;
        JsonObject options = null;
        if (written instanceof JsonPrimitive p && p.isString()) {
            type = key(p.getAsString(), "particle");
        } else if (written instanceof JsonObject object) {
            if (!(object.get("type") instanceof JsonPrimitive t) || !t.isString()) {
                throw new Refused("particle: an options object names its particle type in 'type'");
            }
            type = key(t.getAsString(), "particle.type");
            options = object;
        } else {
            throw new Refused("particle must be a particle type id or an options object with a type");
        }
        Vector motion = null;
        if (json.has("motion")) {
            if (!(json.get("motion") instanceof JsonArray array) || array.size() != 3) {
                throw new Refused("motion must be three numbers");
            }
            double[] m = new double[3];
            for (int i = 0; i < 3; i++) {
                m[i] = finite(array.get(i), "motion");
            }
            motion = new Vector(m[0], m[1], m[2]);
        }
        return new EventAction.SpawnParticle(type, options, whole(json, "count", 1, 1, MAX_PARTICLES),
                number(json, "spread", 0f, 0, Float.MAX_VALUE), number(json, "speed", 0f, 0, Float.MAX_VALUE), motion,
                bool(json, "force", false));
    }

    private static void closed(JsonObject json, Set<String> keys) throws Refused {
        for (String key : json.keySet()) {
            if (!keys.contains(key)) {
                throw new Refused("unknown field '" + key + "'");
            }
        }
    }

    private static String text(JsonObject json, String name) throws Refused {
        if (!(json.get(name) instanceof JsonPrimitive p) || !p.isString()) {
            throw new Refused(name + (json.has(name) ? " must be text" : " is missing"));
        }
        return p.getAsString();
    }

    /** An id; one written without a namespace is {@code minecraft:}'s, as the Fabric runtime reads it. */
    private static NamespacedKey id(JsonObject json, String name) throws Refused {
        return key(text(json, name), name);
    }

    private static NamespacedKey key(String text, String name) throws Refused {
        NamespacedKey key = text.isEmpty() ? null : NamespacedKey.fromString(text);
        if (key == null) {
            throw new Refused(name + ": '" + text + "' is not an id");
        }
        return key;
    }

    private static double finite(JsonElement value, String name) throws Refused {
        if (!(value instanceof JsonPrimitive p) || !p.isNumber() || !Double.isFinite(p.getAsDouble())) {
            throw new Refused(name + " must be a number");
        }
        return p.getAsDouble();
    }

    /** A number from {@code min} to {@code max}; {@code fallback} null makes the field required. */
    private static float number(JsonObject json, String name, Float fallback, float min, float max) throws Refused {
        if (!json.has(name)) {
            if (fallback == null) {
                throw new Refused(name + " is missing");
            }
            return fallback;
        }
        double value = finite(json.get(name), name);
        if (value < min || value > max) {
            throw new Refused(name + " is " + plain(value) + "; it must be " + (max == Float.MAX_VALUE ? plain(min) + " or more"
                    : plain(min) + " to " + plain(max)));
        }
        return (float) value;
    }

    private static int whole(JsonObject json, String name, int fallback, int min, int max) throws Refused {
        if (!json.has(name)) {
            return fallback;
        }
        double value = finite(json.get(name), name);
        if (value != Math.rint(value)) {
            throw new Refused(name + " must be a whole number");
        }
        if (value < min || value > max) {
            throw new Refused(name + " is " + plain(value) + "; it must be " + (max == Integer.MAX_VALUE ? min + " or more"
                    : min + " to " + max));
        }
        return (int) value;
    }

    private static boolean bool(JsonObject json, String name, boolean fallback) throws Refused {
        if (!json.has(name)) {
            return fallback;
        }
        if (!(json.get(name) instanceof JsonPrimitive p) || !p.isBoolean()) {
            throw new Refused(name + " must be true or false");
        }
        return p.getAsBoolean();
    }

    private static Target target(JsonObject json) throws Refused {
        if (!json.has("target")) {
            return Target.SELF;
        }
        String text = text(json, "target");
        for (Target target : Target.values()) {
            if (target.serialName().equals(text)) {
                return target;
            }
        }
        throw new Refused("target: '" + text + "' is not self or other");
    }

    private static Direction direction(JsonObject json) throws Refused {
        if (!json.has("direction")) {
            return Direction.LOOK;
        }
        String text = text(json, "direction");
        for (Direction direction : Direction.values()) {
            if (direction.serialName().equals(text)) {
                return direction;
            }
        }
        throw new Refused("direction: '" + text + "' is not look, horizontal or up");
    }

    /** {@code explode}'s {@code at}: true for {@code other}. */
    private static boolean at(JsonObject json) throws Refused {
        if (!json.has("at")) {
            return false;
        }
        String text = text(json, "at");
        if (!text.equals("self") && !text.equals("other")) {
            throw new Refused("at: '" + text + "' is not self or other");
        }
        return text.equals("other");
    }

    private static int[] offset(JsonObject json) throws Refused {
        if (!json.has("offset")) {
            return new int[3];
        }
        if (!(json.get("offset") instanceof JsonArray array) || array.size() != 3) {
            throw new Refused("offset must be three whole numbers");
        }
        int[] out = new int[3];
        for (int i = 0; i < 3; i++) {
            double value = finite(array.get(i), "offset");
            if (value != Math.rint(value) || Math.abs(value) > Integer.MAX_VALUE) {
                throw new Refused("offset must be three whole numbers");
            }
            out[i] = (int) value;
        }
        return out;
    }

    /** A number without a trailing {@code .0}. */
    private static String plain(double value) {
        return value == Math.rint(value) && Math.abs(value) < 1e15 ? Long.toString((long) value) : Double.toString(value);
    }
}
